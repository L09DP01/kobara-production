import {z} from 'zod';
import {CHECKOUT_METHODS} from './checkout-session-security';

export const widgetSchema=z.object({
  id:z.string().uuid().optional(),name:z.string().trim().min(1).max(100),
  methods:z.array(z.enum(CHECKOUT_METHODS)).min(1).max(6).refine(methods=>new Set(methods).size===methods.length),
  appearance:z.object({color:z.string().regex(/^#[a-fA-F0-9]{6}$/),borderRadius:z.number().int().min(0).max(8),
    theme:z.enum(['light','dark']),layout:z.enum(['list','grid']),language:z.enum(['fr','en','ht'])}).strict(),
  active:z.boolean(),
}).strict();
