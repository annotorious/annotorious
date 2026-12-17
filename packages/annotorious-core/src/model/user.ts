import { customAlphabet } from 'nanoid';

export interface User {

  id: string;

  type?: string;

  name?: string;

}

export const createAnonymousGuest = (): User => {
  const nanoid = customAlphabet('1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ_', 20);
  return { id: nanoid() }
}