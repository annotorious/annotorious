import { atom } from 'nanostores';

export type ViewportObserver= ReturnType<typeof createViewportObserver>;

export const createViewportObserver = () => {

  const inViewport = atom<string[]>([]);

  return { 
    subscribe: inViewport.subscribe.bind(inViewport), 
    listen: inViewport.listen.bind(inViewport),
    get: inViewport.get.bind(inViewport),
    set: inViewport.set.bind(inViewport)
  };

}
