import fs from "node:fs";

const file = "data/demo/case.json";
if (!fs.existsSync(file)) {
  console.error(`missing ${file}`);
  process.exit(1);
}
console.log("ok");
