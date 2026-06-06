import 'react-native-get-random-values';
import { registerGlobals } from '@livekit/react-native';
registerGlobals();

// LiveKit's livekit-client uses Event in abort handlers; Hermes doesn't expose it globally
declare const global: any;
if (typeof global.Event === 'undefined') {
  global.Event = class Event {
    type: string;
    bubbles: boolean;
    cancelable: boolean;
    constructor(type: string, options?: { bubbles?: boolean; cancelable?: boolean }) {
      this.type = type;
      this.bubbles = options?.bubbles ?? false;
      this.cancelable = options?.cancelable ?? false;
    }
  };
}

import 'expo-router/entry';
