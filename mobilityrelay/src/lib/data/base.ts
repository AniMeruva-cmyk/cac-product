'use client';

import { createContext, useContext } from 'react';

/** Route prefix of the current workspace: '/demo' (isolated fictional data) or '/org' (real organization). */
export const BaseContext = createContext<'/demo' | '/org'>('/demo');
export const useBase = () => useContext(BaseContext);
