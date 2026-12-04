/** Match the old Nest API's missing-route response without retrying resource 404s. */
export function isMissingProgramReadRoute(
  result: { response: Response; error?: unknown },
  path: string,
): boolean {
  const { error } = result;
  return (
    result.response.status === 404 &&
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    error.message === 'Cannot GET ' + path
  );
}
