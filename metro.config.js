const path = require('path');
const {getDefaultConfig} = require('expo/metro-config');
const {withNativewind} = require('nativewind/metro');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);
config.resolver.sourceExts.push('sql');

// See shims/gestureHandlerForUiLib.js
const uiLibPath = `${path.sep}node_modules${path.sep}react-native-ui-lib${path.sep}`;
const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'react-native-gesture-handler' && context.originModulePath.includes(uiLibPath)) {
    return {type: 'sourceFile', filePath: path.join(__dirname, 'shims', 'gestureHandlerForUiLib.js')};
  }
  return (defaultResolveRequest ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = withNativewind(config);
