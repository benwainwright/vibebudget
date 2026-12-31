import type { ExtractSchema } from 'hono/types';
import type { AppType } from '#src/app.ts';

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

type Schema = ExtractSchema<AppType>;

type WithoutQuery<Path extends string> = Path extends `${infer Start}?${string}` ? Start : Path;

type SegmentMatches<Segment extends string, Pattern extends string> = Pattern extends `:${string}`
  ? true
  : Segment extends Pattern
    ? true
    : false;

type PathMatches<Path extends string, Pattern extends string> = Path extends `${infer Segment}/${infer Rest}`
  ? Pattern extends `${infer PatternSegment}/${infer PatternRest}`
    ? SegmentMatches<Segment, PatternSegment> extends true
      ? PathMatches<Rest, PatternRest>
      : false
    : false
  : Pattern extends `${string}/${string}`
    ? false
    : SegmentMatches<Path, Pattern>;

type Served<TypeM extends Method> = {
  [Pattern in keyof Schema]: `$${Lowercase<TypeM>}` extends keyof Schema[Pattern] ? Pattern : never;
}[keyof Schema];

type RouteFor<TypeM extends Method, Path extends string, Pattern extends Served<TypeM> = Served<TypeM>> = Path extends Pattern
  ? Path
  : Pattern extends string
    ? PathMatches<Path, Pattern> extends true
      ? Pattern
      : never
    : never;

type EndpointFor<TypeM extends Method, Pattern> = Pattern extends keyof Schema
  ? `$${Lowercase<TypeM>}` extends infer Key
    ? Key extends keyof Schema[Pattern]
      ? Schema[Pattern][Key]
      : never
    : never
  : never;

type Refusal = { error: string } | { success: false };

type OutputOf<Endpoint> = Endpoint extends { output: infer Output } ? (Output extends Refusal ? never : Output) : never;

export type BodyOf<TypeM extends Method, Path extends string> = OutputOf<EndpointFor<TypeM, RouteFor<TypeM, `/api${WithoutQuery<Path>}`>>>;
