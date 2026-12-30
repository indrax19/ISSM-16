import { useEffect, useState } from 'react';
import { complaintsAPI } from '@/integrations/firebase/complaintsAPI';

export function useUnresolvedComplaintsCount() {
  const [count, setCount] = useState(0);

  useEffect(() => complaintsAPI.subscribeUnresolvedCount(setCount), []);

  return count;
}
