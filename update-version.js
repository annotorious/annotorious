/**
 * Sets a new version number for a joint release of all workspace packages,
 * and updates the dependencies between them. Plugins are not workspaces: they
 * are versioned and published independently, and are not touched.
 *
 * Usage: node update-version.js <version>
 */
const fs = require('fs');
const path = require('path');

const DEPENDENCY_TYPES = ['dependencies', 'peerDependencies', 'devDependencies'];

const readJson = filePath => JSON.parse(fs.readFileSync(filePath, 'utf8'));

const main = () => {
  const newVersion = process.argv[2];

  if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(newVersion || '')) {
    console.error('Usage: node update-version.js <version>, e.g. 4.0.0 or 4.0.0-preview.2');
    process.exit(1);
  }

  const rootPath = path.join(__dirname, 'package.json');

  const packages = [
    rootPath,
    ...readJson(rootPath).workspaces.map(dir => path.join(__dirname, dir, 'package.json'))
  ].map(filePath => ({ filePath, data: readJson(filePath) }));

  const names = new Set(packages.map(({ data }) => data.name));

  packages.forEach(({ filePath, data }) => {
    data.version = newVersion;

    DEPENDENCY_TYPES.forEach(type => {
      Object.keys(data[type] || {})
        .filter(name => names.has(name))
        .forEach(name => data[type][name] = newVersion);
    });

    fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
    console.log(`Updated ${data.name}`);
  });

  console.log(`\nAll packages updated to version ${newVersion}. Run 'npm install' to update package-lock.json.`);
};

main();
