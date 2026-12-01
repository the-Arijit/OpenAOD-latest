/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-7e5eb42b'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "a9a6dc5d9d6f5a67005417f69e50458b"
  }, {
    "url": "pwa-512x512.png",
    "revision": "c38972289ebeba6d81a50872e07bc582"
  }, {
    "url": "pwa-192x192.png",
    "revision": "3cd4686a7e55132ccbcc0c83692ef94e"
  }, {
    "url": "index.html",
    "revision": "f1fefaceea323afd2dd0abdc16efe799"
  }, {
    "url": "icon.svg",
    "revision": "da61322be92404ee88850b12c77bf136"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "0e6bdba24c0d3e198cc0070b199f4a23"
  }, {
    "url": "assets/index-DYZ5ZV52.js",
    "revision": null
  }, {
    "url": "assets/index-CKLWNvXd.css",
    "revision": null
  }, {
    "url": "assets/aistudio/image_cb415d95.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_a6fd8d74.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_20aae238.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Jumpscare_Sound_Effects__Free_Download__7906af89.mp3",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "0e6bdba24c0d3e198cc0070b199f4a23"
  }, {
    "url": "icon.svg",
    "revision": "da61322be92404ee88850b12c77bf136"
  }, {
    "url": "pwa-192x192.png",
    "revision": "3cd4686a7e55132ccbcc0c83692ef94e"
  }, {
    "url": "pwa-512x512.png",
    "revision": "c38972289ebeba6d81a50872e07bc582"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "a9a6dc5d9d6f5a67005417f69e50458b"
  }, {
    "url": "manifest.webmanifest",
    "revision": "14b809669a74af2ee4c269765bec011c"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));

}));
