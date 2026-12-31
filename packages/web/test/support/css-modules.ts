import { plugin } from 'bun';
import { readFileSync } from 'node:fs';

const CLASS_NAME = /\.([A-Za-z_][\w-]*)/g;
const OUTSIDE_THE_MODULE = /:global\(([^)]*)\)/g;

const findClassNames = (css: string) => [...css.matchAll(CLASS_NAME)].flatMap(([, name]) => name ?? []);

function addToPage(css: string) {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
}

plugin({
  name: 'css-modules',
  setup(build) {
    build.onLoad({ filter: /\.module\.css$/ }, ({ path }) => {
      const css = readFileSync(path, 'utf8').replaceAll(OUTSIDE_THE_MODULE, '$1');
      addToPage(css);
      return { exports: { default: Object.fromEntries(findClassNames(css).map((name) => [name, name])) }, loader: 'object' };
    });
  },
});
