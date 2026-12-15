import { Component } from 'react';

/** Keep the application shell usable if a route or lazy chunk fails. */
export default class RouteBoundary extends Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error, info) { console.error('Route failed to render', error, info.componentStack); }
  render() {
    if (this.state.failed) return <div className="editorial-page"><div className="retry-panel" role="alert"><h1>Không thể hiển thị trang</h1><p>Đã xảy ra lỗi. Bạn có thể thử tải lại trang hoặc quay lại khu vực khác.</p><button className="solid-button" type="button" onClick={() => window.location.reload()}>Tải lại trang</button></div></div>;
    return this.props.children;
  }
}
