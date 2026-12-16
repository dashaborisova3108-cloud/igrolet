const fs = require('node:fs');
const path = require('node:path');

// Expo regenerates android/ on CI. Apply the hook to the pinned WebView client after npm ci.
const library = path.dirname(require.resolve('react-native-webview/package.json'));
const client = path.join(library, 'android/src/main/java/com/reactnativecommunity/webview/RNCWebViewClient.java');
const source = fs.readFileSync(client, 'utf8');
const marker = 'public class RNCWebViewClient extends WebViewClient {';
const hook = fs.readFileSync(path.join(__dirname, 'resource-header.java.inc'), 'utf8');
if (!source.includes(hook)) {
  if (!source.includes(marker) || source.includes('shouldInterceptRequest(')) {
    throw new Error('Review RNCWebViewClient before applying the resource header hook');
  }
  fs.writeFileSync(client, source.replace(marker, marker + '\n' + hook));
}
