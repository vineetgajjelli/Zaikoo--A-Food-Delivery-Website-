"use client";
import { Component, useRef, useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { motion, useReducedMotion, useInView } from "framer-motion";
import { Rotate3D } from "lucide-react";
const Platter = dynamic(() => import("./Platter"), { ssr: false });
class SceneBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.fail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
export default function Showcase({ img, cat }) {
  const ref = useRef(),
    control = useRef({ x: 0, y: 0, spin: -0.2 });
  const active = useInView(ref),
    reduced = useReducedMotion();
  const [enabled, enable] = useState(false),
    [loaded, ready] = useState(null);
  const live = enabled && loaded === img;
  useEffect(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (gl) {
      enable(true);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  }, []);
  const fail = () => enable(false);
  function move(e) {
    const c = control.current,
      b = ref.current.getBoundingClientRect();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      c.spin += (e.clientX - c.last) * 0.014;
      c.last = e.clientX;
    } else if (reduced || e.pointerType === "touch") return;
    c.invalidate?.();
    c.x = ((e.clientX - b.left) / b.width) * 2 - 1;
    c.y = ((e.clientY - b.top) / b.height) * 2 - 1;
  }
  function reset() {
    control.current.invalidate?.();
    control.current.x = control.current.y = 0;
  }
  return (
    <div
      ref={ref}
      className="showcase"
      role={live ? "group" : "img"}
      aria-label={
        live ? cat + ". Drag or use left and right arrows to rotate" : cat
      }
      tabIndex={live ? 0 : undefined}
      onPointerDown={(e) => {
        control.current.last = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={move}
      onPointerLeave={reset}
      onLostPointerCapture={reset}
      onKeyDown={(e) => {
        if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
          e.preventDefault();
          control.current.invalidate?.();
          control.current.spin += e.key === "ArrowLeft" ? -0.42 : 0.42;
        }
      }}
    >
      <div className="orbit" aria-hidden>
        <i />
        <i />
        <i />
      </div>
      {!live && (
        <div className={"plate p" + img}>
          <img src={"/photos/" + img + ".webp"} alt="" />
        </div>
      )}
      {enabled && (
        <motion.div
          className="scene"
          animate={{ opacity: live ? 1 : 0 }}
          transition={{ duration: 0.15 }}
        >
          <SceneBoundary fail={fail}>
            <Platter {...{ img, control, ready, active, reduced, fail }} />
          </SceneBoundary>
        </motion.div>
      )}
      {live && (
        <span className="drag row">
          <Rotate3D size={16} />
          Drag to rotate
        </span>
      )}
    </div>
  );
}
