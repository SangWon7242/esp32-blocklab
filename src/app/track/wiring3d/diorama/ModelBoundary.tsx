import { Component, type ReactNode } from "react";
import { useGLTF } from "@react-three/drei";

// 네트워크 오류가 나도 회로나 카메라를 리셋하지 않고 배경만 다시 불러온다.
export class ModelBoundary extends Component<
  { children: ReactNode; fallback?: ReactNode; url: string },
  { failed: boolean; tries: number }
> {
  state = { failed: false, tries: 0 };
  timer?: ReturnType<typeof setTimeout>;
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    if (this.state.tries < 2) this.timer = setTimeout(this.retry, 1500 * 2 ** this.state.tries);
    window.addEventListener("online", this.retry);
  }
  retry = () => {
    this.cleanup();
    useGLTF.clear(this.props.url);
    this.setState((s) => ({ failed: false, tries: s.tries + 1 }));
  };
  cleanup() {
    clearTimeout(this.timer);
    window.removeEventListener("online", this.retry);
  }
  componentWillUnmount() {
    this.cleanup();
  }
  render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}
