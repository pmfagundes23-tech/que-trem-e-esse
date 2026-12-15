import { Component, type ReactNode } from 'react'

/** If anything breaks inside a room, offer a clean way out instead of a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode; onReset: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(e: unknown) {
    console.error(e)
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="home">
        <div className="home-in">
          <p>Algo deu errado nesta sala.</p>
          <button
            className="b am"
            onClick={() => {
              this.setState({ failed: false })
              this.props.onReset()
            }}
          >
            Começar do zero
          </button>
        </div>
      </main>
    )
  }
}
