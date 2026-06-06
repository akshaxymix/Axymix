const Handlebars = require('handlebars');
const fs = require('fs');
const path = require('path');

const TEMPLATE_DIR = path.join(__dirname, 'templates');

// Compiled template cache — templates are loaded once and reused
const cache = new Map();

function load(name) {
  if (cache.has(name)) return cache.get(name);
  const src = fs.readFileSync(path.join(TEMPLATE_DIR, `${name}.hbs`), 'utf8');
  const compiled = Handlebars.compile(src);
  cache.set(name, compiled);
  return compiled;
}

// Renders a named template wrapped in base.hbs
function render(templateName, data) {
  const renderBody = load(templateName);
  const renderBase = load('base');

  const body = renderBody(data);
  return renderBase({ ...data, body, year: new Date().getFullYear() });
}

module.exports = { render };
