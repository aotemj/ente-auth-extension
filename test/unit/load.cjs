// Lets tests require the TypeScript sources directly, without a build.
const fs = require("fs");
const path = require("path");
const Module = require("module");
const ts = require("typescript");

const shared = path.resolve(__dirname, "../../src/shared");
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
    return resolve.call(this, request.replace(/^@shared\//, `${shared}/`), ...rest);
};
require.extensions[".ts"] = (module, file) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(file, "utf8"), {
        compilerOptions: { module: "commonjs", target: "es2022", esModuleInterop: true },
    });
    module._compile(outputText, file);
};

module.exports = (name) => require(`${shared}/${name}.ts`);
