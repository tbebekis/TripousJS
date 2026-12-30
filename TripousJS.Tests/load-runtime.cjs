const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { createContext, runInContext } = require("node:vm");

function loadRuntime(...bundles) {
    // Defer DOM-ready callbacks and leave HTML culture detection unset.
    const context = createContext({
        document: {
            readyState: "loading",
            addEventListener() {},
            querySelector() {
                return null;
            }
        }
    });

    for (const name of ["tp.js", "tp-Data.js", ...bundles]) {
        const filename = resolve(__dirname, "../TripousJS.Assets/wwwroot/js", name);
        runInContext(readFileSync(filename, "utf8"), context, { filename });
    }

    return runInContext("tp", context);
}

module.exports = { loadRuntime };
