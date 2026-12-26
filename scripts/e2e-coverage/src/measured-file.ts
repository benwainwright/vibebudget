export interface Range {
  start: number;
  end: number;
  count: number;
}

export interface BranchRange extends Range {
  none?: boolean;
}

export interface MeasuredFile {
  sourcePath: string;
  source?: string;
  data?: { functions?: Range[]; branches?: BranchRange[] };
}
