export async function attempt<Result, Fallback>(
  work: () => Promise<Result>,
  onFailure: (error: unknown) => Fallback | Promise<Fallback>,
): Promise<Result | Fallback> {
  try {
    return await work();
  } catch (error) {
    return onFailure(error);
  }
}
