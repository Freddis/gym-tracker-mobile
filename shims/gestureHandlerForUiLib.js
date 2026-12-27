// react-native-ui-lib still calls gestureHandlerRootHOC, which was removed in
// react-native-gesture-handler 3. metro.config.js points only ui-lib's imports here.
// Remove this once ui-lib supports gesture-handler 3.
import React from 'react';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import hoistNonReactStatics from 'hoist-non-react-statics';

export * from 'react-native-gesture-handler';

export function gestureHandlerRootHOC(Component, containerStyles) {
  function Wrapper(props) {
    return (
      <GestureHandlerRootView style={[{flex: 1}, containerStyles]}>
        <Component {...props} />
      </GestureHandlerRootView>
    );
  }
  Wrapper.displayName = `gestureHandlerRootHOC(${Component.displayName || Component.name})`;
  hoistNonReactStatics(Wrapper, Component);
  return Wrapper;
}
