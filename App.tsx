import React from 'react';
import { Text, View } from 'react-native';
import MeskeremHotelApp from './index';

interface ErrorBoundaryState {
  error: Error | null;
}

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <View
          style={{
            flex: 1,
            minHeight: '100%',
            backgroundColor: '#080808',
            justifyContent: 'center',
            alignItems: 'center',
            padding: 24,
          }}
        >
          <Text style={{ color: '#F4D27A', fontSize: 20, fontWeight: '700', marginBottom: 8 }}>
            Meskerem Hotel — Startup Error
          </Text>
          <Text style={{ color: '#FAF4E8', fontSize: 13, textAlign: 'center' }}>
            {this.state.error.message}
          </Text>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <RootErrorBoundary>
      <MeskeremHotelApp />
    </RootErrorBoundary>
  );
}
