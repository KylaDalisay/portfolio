
// Generates .pages.yml from the same field lists the Studio uses.
//   npm run gen:pages    writes the file
//   npm run test:pages   checks that the file is current and that nothing has drifted

import { promises as fs } from 'node:fs';
import YAML from 'yaml';
import {
  configs,
  type Field,
  type CollectionConfig,
} from '../src/lib/studio-collections';
import {
  BLOCK_DEFS,
  type BlockField,
} from '../src/lib/section-templates';
import {
  TEMPLATE_IDS,
  LAYOUTS,
  BACKGROUNDS,
  ACCENTS,
  SECTION_ICONS,
  BLOCK_TYPES,
} from '../src/lib/section-shared';

const MONTH = {
  regex: '^\\d{4}(-\\d{2})?$',
  message: 'Use YYYY or YYYY-MM, for example 2026-03',
};

const URL_RE = {
  regex: '^https?://\\S+$',
  message: 'Must start with https://',
};

const EMAIL_RE = {
  regex: '^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$',
  message: 'Enter a valid email address',
};

const LINK_RE = {
  regex: '^(https?://\\S+|mailto:\\S+|/(?!/)\\S*|#[A-Za-z0-9_-]+)$',
  message: 'Use https://…, mailto:, a /path, or #anchor',
};

const URL_KEYS = new Set([
  'github',
  'notion',
  'demo',
  'credentialUrl',
  'linkedin',
  'url',
]);

type Out = Record<string, unknown>;

function mapField(f: Field): Out {
  const out: Out = {
    name: f.key,
    label: f.label,
  };

  if (f.required) out.required = true;

  if (f.help && f.type !== 'list') {
    out.description = f.help;
  }

  switch (f.type) {
    case 'text':
      out.type = 'string';

      if (URL_KEYS.has(f.key)) out.pattern = URL_RE;
      if (f.key === 'email') out.pattern = EMAIL_RE;

      break;

    case 'textarea':
      out.type = 'text';
      break;

    case 'select':
      out.type = 'select';
      out.options = {
        values: [...(f.options ?? [])].filter(Boolean),
      };

      if (f.key === 'status') out.default = 'draft';

      break;

    case 'boolean':
      out.type = 'boolean';

      if (f.key === 'visible') out.default = true;

      break;

    case 'month':
      out.type = 'string';
      out.pattern = MONTH;
      break;

    case 'number':
      out.type = 'number';
      out.default = 0;
      break;

    case 'list':
      out.type = f.key === 'gallery' ? 'image' : 'string';
      out.list = true;
      break;

    case 'image':
      out.type = 'image';
      break;

    case 'file':
      out.type = 'file';
      break;

    case 'repeater':
      out.type = 'object';
      out.list = true;
      out.fields = (f.fields ?? []).map(mapField);
      break;
  }

  return out;
}

function mapBlockField(f: BlockField): Out {
  const out: Out = {
    name: f.key,
    label: f.label,
  };

  if (f.required) out.required = true;
  if (f.help) out.description = f.help;

  switch (f.type) {
    case 'text':
      out.type = 'string';
      break;

    case 'textarea':
      out.type = 'text';
      break;

    case 'link':
      out.type = 'string';
      out.pattern = LINK_RE;
      break;

    case 'image':
      out.type = 'image';
      break;

    case 'select':
      out.type = 'select';
      out.options = {
        values: [...(f.options ?? [])],
      };
      break;

    case 'icon':
      out.type = 'select';
      out.options = {
        values: [...SECTION_ICONS],
      };
      break;
  }

  return out;
}

const select = (
  name: string,
  label: string,
  values: readonly string[],
  def: string,
  required = false,
): Out => ({
  name,
  label,
  type: 'select',
  options: {
    values: [...values],
  },
  default: def,
  ...(required ? { required: true } : {}),
});

function sectionFields(): Out[] {
  return [
    {
      name: 'title',
      label: 'Section title',
      type: 'string',
      required: true,
    },
    {
      name: 'description',
      label: 'Short description',
      type: 'text',
    },
    select('template', 'Template', TEMPLATE_IDS, 'text-image', true),
    select('layout', 'Layout', LAYOUTS, 'text', true),
    {
      name: 'columns',
      label: 'Columns (grids and galleries)',
      type: 'number',
      default: 3,
      options: {
        min: 2,
        max: 4,
      },
    },
    select('align', 'Heading alignment', ['left', 'center'], 'left'),
    select(
      'imageSide',
      'Image side (text and image layout)',
      ['left', 'right'],
      'right',
    ),
    select('background', 'Background', BACKGROUNDS, 'default'),
    select('accent', 'Accent color', ACCENTS, 'primary'),
    {
      name: 'ownPage',
      label: 'Show on its own page instead of the home page',
      type: 'boolean',
      default: false,
    },
    {
      name: 'order',
      label: 'Order',
      type: 'number',
      default: 0,
      description: 'Lower numbers come first. Dragging sections in the Studio sets this.',
    },
    {
      name: 'visible',
      label: 'Visible on the website',
      type: 'boolean',
      default: true,
    },
    select(
      'status',
      'Publishing status',
      ['draft', 'review', 'published'],
      'draft',
    ),
    {
      name: 'blocks',
      label: 'Content blocks',
      type: 'block',
      list: true,
      blockKey: 'type',
      blocks: BLOCK_TYPES.map((t) => ({
        name: t,
        label: BLOCK_DEFS[t].label,
        fields: BLOCK_DEFS[t].fields.map(mapBlockField),
      })),
    },
  ];
}

function entry(name: string, cfg: CollectionConfig): Out {
  if (cfg.kind === 'single') {
    return {
      name,
      label: cfg.plural,
      type: 'file',
      path: `src/content/${cfg.file}`,
      fields: cfg.fields.map(mapField),
    };
  }

  const fields =
    name === 'sections'
      ? sectionFields()
      : cfg.fields.map(mapField);

  if (cfg.hasBody) {
    fields.push({
      name: 'body',
      label: 'Full description (Markdown)',
      type: 'text',
    });
  }

  const extension = cfg.ext ?? 'md';

  return {
    name,
    label: cfg.plural,
    type: 'collection',
    path: `src/content/${cfg.dir}`,

    // Match the file format expected by Astro.
    format: extension === 'json' ? 'json' : 'yaml-frontmatter',

    // New entries must use the collection's configured extension.
    filename: `{year}-{month}-{day}-{primary}.${extension}`,

    fields,

    view: {
      fields: cfg.hasStatus
        ? [cfg.metaKey, 'status']
        : [cfg.metaKey],
      primary: cfg.titleKey,
    },
  };
}

const config = {
  media: {
    input: 'public/media',
    output: '/media',
    extensions: [
      'png',
      'jpg',
      'jpeg',
      'webp',
      'gif',
      'pdf',
    ],
    rename: 'safe',
  },

  content: Object.entries(configs).map(([name, cfg]) =>
    entry(name, cfg),
  ),
};

const header =
  '# GENERATED by `npm run gen:pages` from src/lib/studio-collections.ts and src/lib/section-templates.ts.\n' +
  '# Do not edit by hand: change those files, then run the command again.\n';

const generated =
  header + YAML.stringify(config, { lineWidth: 0 });

// ---- Drift check: schemas versus form fields ----

const problems: string[] = [];

const sectionKeys = new Set(
  sectionFields().map((f) => String(f.name)),
);

for (const [name, cfg] of Object.entries(configs)) {
  const shape = (cfg.schema as any).shape ?? {};

  const formKeys =
    name === 'sections'
      ? sectionKeys
      : new Set(cfg.fields.map((f) => f.key));

  for (const key of Object.keys(shape)) {
    if (!formKeys.has(key)) {
      problems.push(
        `${name}: "${key}" is in the schema but missing from the forms`,
      );
    }
  }

  for (const key of formKeys) {
    if (!(key in shape)) {
      problems.push(
        `${name}: "${key}" is in the forms but not in the schema`,
      );
    }
  }
}

const check = process.argv.includes('--check');

if (check) {
  const current = await fs
    .readFile('.pages.yml', 'utf8')
    .catch(() => '');

  if (current !== generated) {
    problems.push(
      '.pages.yml is out of date. Run: npm run gen:pages',
    );
  }

  if (problems.length) {
    console.error('FAIL\n- ' + problems.join('\n- '));
    process.exit(1);
  }

  console.log(
    'PASS: schemas, Studio forms, and .pages.yml all agree.',
  );
} else {
  if (problems.length) {
    console.error(
      'Cannot generate:\n- ' + problems.join('\n- '),
    );
    process.exit(1);
  }

  await fs.writeFile('.pages.yml', generated);

  console.log('Wrote .pages.yml');
}
