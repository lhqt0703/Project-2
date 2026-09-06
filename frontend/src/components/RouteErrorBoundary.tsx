import { Component, type ReactNode } from "react";
import RoomLoadStatus from "./RoomLoadStatus";

export default class RouteErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <RoomLoadStatus error="Không tải được giao diện. Vui lòng tải lại hoặc quay về sảnh." /> : this.props.children;
  }
}
