/**
 * AJK CodeDoctor AI — CycloneDX v1.5 SBOM Generator
 * Reads exact installed package versions from node_modules/package.json and AJK-CodeDoctor-AI/composer.json.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

interface ComponentEntry {
  type: 'library' | 'application' | 'framework';
  'bom-ref': string;
  name: string;
  version: string;
  scope: 'required' | 'optional';
  licenses?: { license: { id?: string; name?: string } }[];
  purl?: string;
  description?: string;
}

const root = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as {
  name: string;
  version: string;
  description: string;
  author: string;
  license: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

const components: ComponentEntry[] = [];

function inspectNpmScope(deps: Record<string, string> | undefined, scope: 'required' | 'optional'): void {
  if (!deps) return;
  for (const [depName, declaredRange] of Object.entries(deps)) {
    const modPkgPath = path.join(root, 'node_modules', ...depName.split('/'), 'package.json');
    let exactVersion = declaredRange.replace(/^[\^~]/, '');
    let licenseStr = 'UNKNOWN';
    let desc = '';
    if (fs.existsSync(modPkgPath)) {
      const modPkg = JSON.parse(fs.readFileSync(modPkgPath, 'utf8')) as {
        version?: string;
        license?: string | { type?: string };
        description?: string;
      };
      if (modPkg.version) exactVersion = modPkg.version;
      if (typeof modPkg.license === 'string') licenseStr = modPkg.license;
      else if (modPkg.license?.type) licenseStr = modPkg.license.type;
      if (modPkg.description) desc = modPkg.description;
    }

    const encodedName = depName.startsWith('@') ? `%40${depName.slice(1)}` : depName;
    components.push({
      type: 'library',
      'bom-ref': `pkg:npm/${encodedName}@${exactVersion}`,
      name: depName,
      version: exactVersion,
      scope,
      licenses: licenseStr !== 'UNKNOWN' ? [{ license: { id: licenseStr } }] : undefined,
      purl: `pkg:npm/${encodedName}@${exactVersion}`,
      description: desc || undefined,
    });
  }
}

inspectNpmScope(pkg.dependencies, 'required');
inspectNpmScope(pkg.devDependencies, 'optional');

const composerPath = path.join(root, 'AJK-CodeDoctor-AI', 'composer.json');
if (fs.existsSync(composerPath)) {
  const comp = JSON.parse(fs.readFileSync(composerPath, 'utf8')) as {
    'require-dev'?: Record<string, string>;
  };
  for (const [phpPkg, constraint] of Object.entries(comp['require-dev'] ?? {})) {
    components.push({
      type: 'library',
      'bom-ref': `pkg:composer/${phpPkg}@${constraint}`,
      name: phpPkg,
      version: constraint,
      scope: 'optional',
      purl: `pkg:composer/${phpPkg}@${constraint}`,
      description: 'Declared PHP development/test dependency (not installed inside container; optional on PHP workstation).',
    });
  }
}

const sbom = {
  bomFormat: 'CycloneDX',
  specVersion: '1.5',
  serialNumber: `urn:uuid:${crypto.randomUUID()}`,
  version: 1,
  metadata: {
    timestamp: new Date().toISOString(),
    component: {
      type: 'application',
      'bom-ref': 'pkg:generic/ajk-codedoctor-ai@0.1.0',
      name: 'AJK CodeDoctor AI',
      version: pkg.version,
      description: pkg.description,
      author: pkg.author,
      licenses: [{ license: { id: pkg.license } }],
    },
    tools: [
      {
        vendor: 'Ehtisham Ali Qadri',
        name: 'ajk-codedoctor-sbom-generator',
        version: '0.1.0',
      },
    ],
  },
  components,
};

const outPath = path.join(root, 'SBOM.cdx.json');
fs.writeFileSync(outPath, `${JSON.stringify(sbom, null, 2)}\n`, 'utf8');
console.log(`Generated ${outPath} with ${components.length} components.`);
