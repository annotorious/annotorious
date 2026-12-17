import type { RuntimeAnnotation } from '../model';

export const sanitize = <T extends RuntimeAnnotation>(annotation: T): T => ({
  ...annotation,
  bodies: annotation.bodies.map(body => ({
    ...body,
    annotationId: annotation.id
  })),
  target: {
    ...annotation.target,
    annotationId: annotation.id
  }
}) as T;

export const normalizeAnnotation = <T extends RuntimeAnnotation>(
  annotation: Omit<T, 'id'> & { id?: T['id'] | undefined }
): T => {
  const id = annotation.id ?? crypto.randomUUID();
  if (!id)
    throw new Error('Cannot add annotation without an id');

  return sanitize({
    ...annotation,
    id
  } as T);
}

export const partitionAddUpdate = <T extends RuntimeAnnotation>(
  annotations: T[],
  existing: ReadonlyMap<string, unknown>
): { all: T[], toAdd: T[], toUpdate: T[] } => {
  const all = annotations.map(annotation => normalizeAnnotation<T>(annotation));
  const toAdd: T[] = [];
  const toUpdate: T[] = [];

  all.forEach(annotation => {
    if (existing.has(annotation.id))
      toUpdate.push(annotation);
    else
      toAdd.push(annotation);
  });

  return { all, toAdd, toUpdate };
}
