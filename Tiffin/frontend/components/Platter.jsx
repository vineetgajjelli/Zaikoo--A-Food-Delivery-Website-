"use client";
import { Canvas, useLoader, useFrame } from "@react-three/fiber";
import { useMemo, useRef, useEffect, Suspense } from "react";
import * as THREE from "three";

// Build a surface of revolution around the camera-facing Z axis.
// The outer rings wrap the toasted edge of the original pizza photograph.
function dishGeometry(pizza, aspect) {
  const positions = [],
    uv = [],
    indices = [],
    segments = 128;
  const profile = pizza
    ? [
        [0, 0.06, 0],
        [0.85, 0.06, 0.85],
        [0.935, 0.108, 0.932],
        [0.97, 0.095, 0.968],
        [0.996, 0.045, 0.981],
        [1, 0, 0.956],
        [0.986, -0.06, 0.932],
        [0.93, -0.084, 0.95],
        [0, -0.084, 0],
      ]
    : [
        [0, 0.06, 0],
        [1, 0.06, 1],
      ];
  profile.forEach(([radius, z, tex], j) => {
    for (let i = 0; i <= segments; i++) {
      const a = (i * Math.PI * 2) / segments,
        x = Math.cos(a),
        y = Math.sin(a);
      const ripple =
        pizza && radius > 0.89
          ? 0.006 * (Math.cos(13 * a) + Math.sin(23 * a))
          : 0;
      positions.push(
        x * (radius + ripple),
        y * (radius + ripple),
        z + 2 * ripple,
      );
      uv.push(
        pizza ? 0.521 + x * tex * 0.249 : 0.5 + x * tex * 0.49,
        pizza ? 0.475 + y * tex * 0.355 : 0.48 + y * tex * 0.49 * aspect,
      );
      if (i && j) {
        const k = j * (segments + 1) + i;
        indices.push(
          k - segments - 2,
          k - 1,
          k,
          k - segments - 2,
          k,
          k - segments - 1,
        );
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function Basil({ position, angle, size }) {
  const leaf = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1, 32, 40),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) * 2,
        y = p.getY(i),
        width = Math.pow(Math.max(0, Math.cos(y * Math.PI)), 0.72);
      p.setXYZ(
        i,
        x * 0.29 * width + y * y * 0.32,
        y,
        0.12 * width * (1 - Math.abs(x)) +
          0.02 * Math.sin(41 * y - 4 * Math.abs(x)) * width -
          0.18 * y * y,
      );
    }
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <mesh
      geometry={leaf}
      position={position}
      rotation={[0.28, 0.32, angle]}
      scale={size}
    >
      <meshStandardMaterial
        color="#66ad28"
        roughness={0.5}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}
function Tomato({ position, size }) {
  return (
    <group position={position} scale={size}>
      <mesh>
        <sphereGeometry args={[1, 32, 24]} />
        <meshStandardMaterial color="#ed3010" roughness={0.28} />
      </mesh>
      <group rotation={[-0.53, 0.34, 0]}>
        {[0, 1, 2, 3, 4].map((i) => (
          <group key={i} rotation={[0, 0, i * 1.257]}>
            <mesh position={[0, 0.31, 0.94]} rotation={[-0.35, 0, 0]}>
              <coneGeometry args={[0.12, 0.84, 5]} />
              <meshStandardMaterial color="#548520" />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}
function Food({ img, control, ready, reduced }) {
  const texture = useLoader(THREE.TextureLoader, "/photos/" + img + ".webp");
  texture.colorSpace = THREE.SRGBColorSpace;
  const pizza = img === 18;
  const aspect = texture.image.width / texture.image.height;
  const geometry = useMemo(() => dishGeometry(pizza, aspect), [pizza, aspect]);
  const dish = useRef(),
    garnish = useRef(),
    stage = useRef();
  useEffect(() => {
    ready(img);
  }, [img, ready]);
  // Let the scene settle after the entrance and render only on interaction.
  const time = useRef(0);
  useFrame(({ viewport, invalidate }, delta) => {
    time.current = Math.min(4, time.current + Math.min(delta, 0.1));
    if (!reduced && time.current < 4) invalidate();
    const { x, y, spin } = control.current;
    const t = reduced ? 0 : time.current;
    const scale = Math.min(
      viewport.width * 0.32,
      viewport.height * (pizza ? 0.5 : 0.45),
    );
    stage.current.scale.setScalar(scale);
    const d = dish.current;
    const target = {
      x: (pizza ? -0.61 : -0.32) + y * 0.16,
      y: 0.24 + x * 0.24,
      z: spin + (pizza ? 0 : 0.2) + 0.042 * Math.sin(t * 0.68),
    };
    for (const axis of ["x", "y", "z"]) {
      const diff = target[axis] - d.rotation[axis];
      if (reduced || Math.abs(diff) < 0.0005) d.rotation[axis] = target[axis];
      else {
        d.rotation[axis] = THREE.MathUtils.damp(
          d.rotation[axis],
          target[axis],
          10,
          delta,
        );
        invalidate();
      }
    }
    d.position.y = Math.sin(t * 1.3) * 0.019;
    garnish.current.rotation.z = 0.035 * Math.sin(t * 1.1) + x * 0.035;
    garnish.current.position.y = 0.04 * Math.cos(t * 1.25) - y * 0.06;
  });
  return (
    <group ref={stage}>
      <group ref={dish} rotation={[-0.61, 0.24, -0.2]}>
        <mesh geometry={geometry}>
          <meshStandardMaterial map={texture} roughness={0.94} />
        </mesh>
        {!pizza && (
          <mesh position={[0, 0, -0.05]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[1.04, 0.89, 0.2, 96]} />
            <meshStandardMaterial color="#fff1d4" />
          </mesh>
        )}
      </group>
      <group ref={garnish}>
        <Basil position={[-1.13, 0.55, 0.2]} size={0.34} angle={0.98} />
        <Basil position={[1.14, -0.29, 0.4]} size={0.41} angle={-0.98} />
        <Basil position={[-0.96, -0.68, 0.45]} size={0.23} angle={-0.7} />
        {img !== 4 && (
          <>
            <Tomato position={[1.03, 0.56, 0.2]} size={0.113} />
            <Tomato position={[-1.27, -0.24, 0.22]} size={0.086} />
          </>
        )}
      </group>
    </group>
  );
}
export default function Platter({ active, ...props }) {
  return (
    <Canvas
      orthographic
      camera={{ position: [0, 0, 6], zoom: 100 }}
      frameloop={active ? "demand" : "never"}
      dpr={[1, 1.75]}
      gl={{ alpha: true, antialias: true, toneMapping: THREE.NoToneMapping }}
      onCreated={({ gl, invalidate }) => {
        props.control.current.invalidate = invalidate;
        gl.domElement.addEventListener("webglcontextlost", props.fail);
      }}
    >
      <ambientLight intensity={1.48} />
      <directionalLight position={[-4, 6, 5]} intensity={1.96} />
      <directionalLight position={[4, -1, 1]} intensity={0.55} />
      <Suspense fallback={null}>
        <Food {...props} />
      </Suspense>
    </Canvas>
  );
}
