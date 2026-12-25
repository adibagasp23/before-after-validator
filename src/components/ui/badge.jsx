import {cn} from '@/lib/utils';
export const Badge=({className,...p})=><span className={cn('inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold',className)} {...p}/>;
