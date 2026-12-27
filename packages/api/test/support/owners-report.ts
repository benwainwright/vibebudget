export async function ownersReport<Report = Record<string, unknown>>(
  response: Response,
): Promise<Report> {
  const { people } = (await response.json()) as { people: [{ person: string } & Report] };
  const [{ person, ...report }] = people;
  if (person !== 'owner') {
    throw new Error(`${person} came before the first person`);
  }
  return report as unknown as Report;
}
