/**
 * The Draco decoder (Apache 2.0, Google; as three.js ships it) as a script of its own (dist/world/meshdec.js, built by
 * tools/build-web.mjs): its text and its WebAssembly, for the workers that unpack the worlds' models
 * (src/js/world/meshDecoder.js). A page opened from file:// cannot fetch either.
 */
import text from 'text:../../../../node_modules/three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js';
import wasm from '../../../../node_modules/three/examples/jsm/libs/draco/gltf/draco_decoder.wasm';

const registry = window.__worldData || (window.__worldData = {});
registry.meshdec = () => ({ text, wasm });
