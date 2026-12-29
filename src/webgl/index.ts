import * as THREE from "three";
import DeltaTime from "../DeltaTime";
import Screen from "./screen/";
import Stats from "stats.js";
import { loadAssists } from "./loader";
import { Vector3 } from "three";

function valMap(x: number, from: [number, number], to: [number, number]) {
  const y = ((x - from[0]) / (from[1] - from[0])) * (to[1] - to[0]) + to[0];

  if (to[0] < to[1]) {
    if (y < to[0]) return to[0];
    if (y > to[1]) return to[1];
  } else {
    if (y > to[0]) return to[0];
    if (y < to[1]) return to[1];
  }

  return y;
}

const BACKGROUND_COLOR = 0x4682b4;
const CAMERA_FOV = 50;

/**
 * How far back the camera sits at the top of the page (start) and once the
 * whole computer is in view (end). Narrow windows need more distance for the
 * same content to fit across them.
 */
function getCameraDistances(width: number, height: number) {
  const aspect = width / height;
  const viewWidthPerUnit =
    2 * Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2)) * aspect;

  // The CRT is 2.66 wide and its glass sits about 0.25 in front of the origin
  const fitScreen = 2.74 / viewWidthPerUnit + 0.25;
  // Turned to the side, the keyboard corner reaches about 2.9 towards the camera
  const fitComputer = 7.1 / viewWidthPerUnit + 2.9;

  return {
    start: Math.max(2.5, fitScreen),
    end: Math.max(10, fitComputer),
  };
}

let viewHeight = document.documentElement.clientHeight;
let scroll = window.scrollY / document.documentElement.clientHeight;
window.addEventListener(
  "scroll",
  (ev) => {
    scroll = window.scrollY / viewHeight;
  },
  { passive: true }
);

export default function WebGL() {
  loadAssists((assists) => {
    const stats = new Stats();
    const hash = window.location.hash;
    if (hash) {
      if (hash.toLowerCase() === "#debug") {
        stats.showPanel(0);
        document.body.appendChild(stats.dom);

        const textarea = document.getElementById(
          "textarea"
        ) as HTMLTextAreaElement;
        textarea.style.zIndex = "3";
        textarea.style.opacity = "1";
      }
    }

    // Canvas
    const canvas = document.querySelector("canvas.webgl") as HTMLCanvasElement;
    if (!canvas) console.error("no canvas");
    /**
     * Sizes
     */
    const sizes = {
      width: document.documentElement.clientWidth,
      height: window.innerHeight,
      cameraDistances: getCameraDistances(
        document.documentElement.clientWidth,
        window.innerHeight
      ),
    };

    // Scene
    const scene = new THREE.Scene();
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.55);
    scene.add(ambientLight);
    scene.background = new THREE.Color(BACKGROUND_COLOR);

    /**
     * Camera
     */
    // Base camera
    const camera = new THREE.PerspectiveCamera(
      CAMERA_FOV,
      sizes.width / sizes.height,
      0.1,
      100
    );
    camera.position.set(0, 0, -2.5);
    // camera.position.set(0, -1, -5.5);
    camera.rotation.set(-Math.PI, 0, Math.PI);
    scene.add(camera);

    // Controls
    const controlProps = {
      computerHeight: 1.5,
      computerAngle: Math.PI * 0.2,
      computerHorizontal: 0.65,

      minAzimuthAngleOffest: -Math.PI * 0.3,
      maxAzimuthAngleOffest: Math.PI * 0.3,

      minPolarAngleOffest: -Math.PI * 0.3,
      maxPolarAngleOffest: 0,
    };

    let mousedown: { x: number; y: number } | null = null;
    function checkIfTouch(event: PointerEvent) {
      if (event.pointerType !== "mouse") {
        mousedown = null;
        computerParallax.x = 0;
        computerParallax.y = 0;
      }
    }
    const computerParallax = { x: 0, y: 0 };
    canvas.addEventListener(
      "pointermove",
      (event) => {
        checkIfTouch(event);
        if (mousedown) {
          computerParallax.x +=
            (event.clientX - mousedown.x) / (window.innerWidth * 0.5);
          computerParallax.x = valMap(computerParallax.x, [-1, 1], [-1, 1]);

          computerParallax.y +=
            (event.clientY - mousedown.y) / (window.innerHeight * 0.5);
          computerParallax.y = valMap(computerParallax.y, [-1, 1], [-1, 1]);

          mousedown = { x: event.clientX, y: event.clientY };
        }
      },
      { passive: true }
    );

    canvas.addEventListener(
      "pointerdown",
      (event) => {
        checkIfTouch(event);
        mousedown = { x: event.clientX, y: event.clientY };
      },
      { passive: true }
    );

    document.addEventListener(
      "pointerup",
      (event) => {
        checkIfTouch(event);
        mousedown = null;
      },
      { passive: true }
    );

    /**
     * Renderer
     */

    const renderer = new THREE.WebGLRenderer({
      canvas: canvas,
    });
    renderer.setSize(sizes.width, sizes.height);
    renderer.setPixelRatio(2);
    renderer.outputEncoding = THREE.sRGBEncoding;

    function updateCanvasSize(width: number, height: number) {
      // Update camera
      camera.aspect = width / height;
      camera.updateProjectionMatrix();

      // Update renderer
      renderer.setSize(width, height);
    }
    window.addEventListener(
      "resize",
      () => {
        // Update sizes

        viewHeight = document.documentElement.clientHeight;
        sizes.width = document.documentElement.clientWidth;
        sizes.height = window.innerHeight;
        updateCanvasSize(sizes.width, sizes.height);
        sizes.cameraDistances = getCameraDistances(sizes.width, sizes.height);
      },
      { passive: true }
    );

    const screen = Screen(assists, renderer);

    const planelikeGeometry = new THREE.BoxGeometry(1, 1, 1);
    const plane = new THREE.Mesh(
      planelikeGeometry,
      // texture
      new THREE.MeshBasicMaterial({ color: "blue" })
    );
    plane.scale.x = 1.33;

    // Materials — desaturate the warm bake texture to grey via shader
    const computerMaterial = new THREE.ShaderMaterial({
      uniforms: { map: { value: assists.bakeTexture } },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D map;
        varying vec2 vUv;
        void main() {
          vec4 c = texture2D(map, vUv);
          float g = dot(c.rgb, vec3(0.299, 0.587, 0.114));
          gl_FragColor = vec4(vec3(g) * vec3(0.70, 0.74, 0.82), c.a);
        }
      `,
    });

    // Floor: the baked shadow, recoloured, over a soft pool of light that fades
    // to the background colour before the plane ends so no edge is visible
    const floorMaterial = new THREE.ShaderMaterial({
      uniforms: {
        map: { value: assists.bakeFloorTexture },
        uBackground: { value: new THREE.Color(BACKGROUND_COLOR) },
        uLight: { value: new THREE.Color(0x7fb6e2) },
        uShadow: { value: new THREE.Color(0x14283a) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        // Brightness of the bake where nothing blocks the light
        #define LIT 0.66

        uniform sampler2D map;
        uniform vec3 uBackground;
        uniform vec3 uLight;
        uniform vec3 uShadow;
        varying vec2 vUv;

        float shadowAt(vec2 uv, float blur) {
          vec3 bake = texture2D(map, uv, blur).rgb;
          float brightness = dot(bake, vec3(0.299, 0.587, 0.114));
          return clamp(1.0 - brightness / LIT, 0.0, 1.0);
        }

        void main() {
          // The baked shadow hugs the computer, so spread a blurred copy
          // around it to ground the computer from further away
          float soft = 0.0;
          for (int i = 0; i < 12; i++) {
            float angle = float(i) * 2.399963;
            float radius = 0.08 * sqrt((float(i) + 0.5) / 12.0);
            vec2 offset = radius * vec2(cos(angle), sin(angle));
            soft += shadowAt(vUv + offset, 5.0) / 12.0;
          }
          float shadow = max(pow(shadowAt(vUv, 0.0), 0.7), smoothstep(0.0, 0.6, soft) * 0.85);

          vec2 edge = min(vUv, 1.0 - vUv);
          shadow *= smoothstep(0.03, 0.2, min(edge.x, edge.y));

          float light = 1.0 - smoothstep(0.1, 0.5, distance(vUv, vec2(0.5)));

          vec3 floorColor = mix(uBackground, uLight, light);
          gl_FragColor = vec4(mix(floorColor, uShadow, shadow * 0.85), 1.0);
        }
      `,
    });

    /**
     * Models
     */
    const computerGroup = new THREE.Group();

    assists.screenMesh.material = screen.screenRenderEngine.material;
    computerGroup.add(assists.screenMesh);

    assists.computerMesh.material = computerMaterial;
    computerGroup.add(assists.computerMesh);

    assists.crtMesh.material = computerMaterial;
    computerGroup.add(assists.crtMesh);

    assists.keyboardMesh.material = computerMaterial;
    computerGroup.add(assists.keyboardMesh);

    assists.shadowPlaneMesh.material = floorMaterial;
    computerGroup.add(assists.shadowPlaneMesh);

    computerGroup.position.x = controlProps.computerHorizontal;
    computerGroup.position.y = controlProps.computerHeight;
    computerGroup.rotation.y = controlProps.computerAngle;
    scene.add(computerGroup);

    /**
     * Animate
     */

    const clock = new THREE.Clock();
    const tick = () => {
      stats.begin();

      const deltaTime = DeltaTime();

      const elapsedTime = clock.getElapsedTime();

      const zoomFac = valMap(scroll, [0, 1], [0, 1]);

      camera.position.z = valMap(
        scroll,
        [0, 1],
        [-sizes.cameraDistances.start, -sizes.cameraDistances.end]
      );

      computerGroup.position.x = controlProps.computerHorizontal * zoomFac;
      computerGroup.position.y = valMap(
        scroll,
        [0, 1],
        [0, controlProps.computerHeight]
      );

      computerGroup.rotation.y = controlProps.computerAngle * zoomFac;

      camera.position.x =
        computerParallax.x * valMap(scroll, [0, 1], [0.2, 5]) * 0.1 +
        camera.position.x * 0.9;
      camera.position.y =
        computerParallax.y * valMap(scroll, [0, 1], [0.2, 1.5]) * 0.1 +
        camera.position.y * 0.9;

      camera.lookAt(new Vector3(0, 0, 0));

      canvas.style.opacity = `${valMap(scroll, [1.25, 1.75], [1, 0])}`;

      if (assists.crtMesh.morphTargetInfluences) {
        assists.crtMesh.morphTargetInfluences[0] = valMap(
          zoomFac,
          [0, 0.1],
          [0.5, 0]
        );
      }

      screen.tick(deltaTime, elapsedTime);

      renderer.setRenderTarget(null);
      renderer.render(scene, camera);

      stats.end();
      // Call tick again on the next frame
      window.requestAnimationFrame(tick);
    };

    window.requestAnimationFrame(tick);
  });
}
