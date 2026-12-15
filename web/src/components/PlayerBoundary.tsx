import { Component, type ReactNode } from 'react';

type Props = { children: ReactNode; onBack: () => void };

export class PlayerBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <main role="alert" style={{ minHeight: '100dvh', display: 'grid', placeContent: 'center',
          gap: 12, padding: 24, textAlign: 'center', background: '#f5f6ef', color: '#222b39' }}>
          <h1>Не удалось открыть игру</h1>
          <p>Проверь соединение и попробуй загрузить игру ещё раз.</p>
          <button type="button" onClick={() => window.location.reload()}>Повторить загрузку</button>
          <button type="button" onClick={this.props.onBack}>← К заставке</button>
        </main>
      );
    }
    return this.props.children;
  }
}
