import type { Context, MiddlewareHandler } from 'hono';
import { declarePolicy } from '#src/app/answer-not-modified.ts';
import type { Repository } from '#src/repository/repository.ts';
import { listSourcesOf, type Read, type Source } from './read-sources.ts';

type Store = Exclude<keyof Repository, 'runAtOnce'>;
type StoreOf<Reading extends Read> = Reading extends `${infer Name}.${string}` ? Name : never;
type MethodOf<Reading extends Read, Name extends Store> = Reading extends `${Name}.${infer Method extends keyof Repository[Name] & string}`
  ? Method
  : never;

export type Access<Reading extends Read = never, Writing extends Store = never> = {
  [Name in Store & (StoreOf<Reading> | Writing)]: Name extends Writing ? Repository[Name] : Pick<Repository[Name], MethodOf<Reading, Name>>;
};

interface Declaration<Reading extends Read, Writing extends Store> {
  read?: readonly Reading[];
  readWhen?: { reads: readonly Reading[]; isNeeded: (context: Context) => boolean };
  write?: readonly Writing[];
  sources?: readonly Source[];
  addToEtag?: (context: Context) => unknown;
}

function selectData<Reading extends Read, Writing extends Store>(
  repository: Repository,
  declaration: Declaration<Reading, Writing>,
): Access<Reading, Writing>;
function selectData(repository: Repository, { read = [], readWhen, write = [] }: Declaration<Read, Store>) {
  const names = new Set([...[...read, ...(readWhen?.reads ?? [])].map((each) => each.split('.', 1)[0]), ...write]);
  return Object.fromEntries(Object.entries(repository).filter(([name]) => names.has(name)));
}

export const createWithData = (repository: Repository) =>
  function withData<const Reading extends Read = never, const Writing extends Store = never>(
    declaration: Declaration<Reading, Writing>,
  ): MiddlewareHandler<{ Variables: { data: Access<Reading, Writing> } }> {
    const data = selectData(repository, declaration);
    const giveData: MiddlewareHandler<{ Variables: { data: Access<Reading, Writing> } }> = async (context, next) => {
      context.set('data', data);
      await next();
    };
    const { read = [], readWhen, write = [], sources = [], addToEtag } = declaration;
    if (write.length > 0) {
      return declarePolicy(giveData);
    }
    return declarePolicy(giveData, async (context) => {
      const reads = readWhen?.isNeeded(context) === true ? [...read, ...readWhen.reads] : read;
      return [await repository.copies.listRevisions([...listSourcesOf(reads), ...sources]), addToEtag?.(context)];
    });
  };

export type WithData = ReturnType<typeof createWithData>;
