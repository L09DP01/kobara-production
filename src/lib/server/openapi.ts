import { OpenApiGeneratorV3, OpenAPIRegistry } from '@asteasolutions/zod-to-openapi';
import {
  PaymentCreatePayloadSchema,
  PaymentResponseSchema,
  WithdrawalCreatePayloadSchema,
  WithdrawalResponseSchema,
} from './validators';
import { z } from 'zod';
import * as fs from 'fs';
import * as path from 'path';

export function generateOpenAPI() {
  const registry = new OpenAPIRegistry();

  registry.registerComponent('securitySchemes', 'BearerAuth', {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'Kobara API key',
  });
  
  registry.registerPath({
    path: '/v1/payments',
    method: 'post',
    summary: 'Create a new payment',
    description: 'Live creation; amount is in major units. Open the returned checkout_url. With provider paypal, this is the official PayPal approval URL; with provider kobara, it is the unified hosted checkout. For an embedded card modal, create a checkout session and use the browser SDK.',
    tags: ['Payments'],
    security: [{ BearerAuth: [] }],
    request: {
      headers: z.object({
        'Idempotency-Key': z.string().min(1).openapi({
          param: {
            name: 'Idempotency-Key',
            in: 'header',
          },
          description: 'Unique key for this payment attempt. Reuse it only when retrying the exact same request.',
          example: '8f3d4e2a-93c2-4c0f-bbe0-95ab31f6d712',
        }),
      }),
      body: {
        content: {
          'application/json': {
            schema: PaymentCreatePayloadSchema,
          },
        },
      },
    },
    responses: {
      '200': {
        description: 'Payment successfully initialized',
        content: {
          'application/json': {
            schema: PaymentResponseSchema.extend({data: PaymentResponseSchema.shape.data.extend({
              available_methods: z.array(z.string()).optional(),
              currency: z.enum(['HTG','USD']).optional(),
              estimated_amount_usd: z.number().nullable().optional(),
              exchange_rate: z.object({
                htg_per_usd:z.number(),source:z.enum(['merchant','kobara']),locked_at:z.string(),
                original_currency:z.literal('HTG'),processing_currency:z.literal('USD'),
                original_amount:z.number(),processing_amount:z.number(),
              }).optional(),
            })}),
          },
        },
      },
      '400': {
        description: 'Bad request (Validation error)'
      },
      '401': { description: 'Unauthorized' },
      '403': { description: 'Permission, account, plan or method not allowed' },
      '409': { description: 'Idempotency conflict' },
      '429': { description: 'Rate limit exceeded' },
      '500': { description: 'Internal error' },
      '502': { description: 'Provider initialization unavailable' },
      '503': { description: 'Redirect configuration unavailable or PAYPAL_UNAVAILABLE (payment ID may already exist; verify it before retrying)' },
    },
  });

  registry.registerPath({
    path: '/v1/withdrawals',
    method: 'post',
    summary: 'Create a MonCash or NatCash withdrawal',
    description: 'Debit a merchant HTG or USD balance and send the net amount, after fees and any currency conversion, to a Haitian mobile wallet.',
    tags: ['Withdrawals'],
    security: [{ BearerAuth: [] }],
    request: {
      headers: z.object({
        'Idempotency-Key': z.string().min(1).max(255).openapi({
          param: { name: 'Idempotency-Key', in: 'header' },
          description: 'Unique key for this withdrawal. Reuse it only when retrying the exact same request.',
          example: 'withdrawal-8f3d4e2a-93c2-4c0f-bbe0-95ab31f6d712',
        }),
      }),
      body: { content: { 'application/json': { schema: WithdrawalCreatePayloadSchema } } },
    },
    responses: {
      '200': { description: 'Withdrawal completed', content: { 'application/json': { schema: WithdrawalResponseSchema } } },
      '202': { description: 'Withdrawal accepted and pending confirmation' },
      '400': { description: 'Invalid request or missing idempotency key' },
      '401': { description: 'Invalid or missing secret API key' },
      '403': { description: 'Merchant, plan, KYC, or USD account does not allow the withdrawal' },
      '409': { description: 'Insufficient available funds, funds pending release, or idempotency conflict' },
      '429': { description: 'Rate limit exceeded' },
      '502': { description: 'Provider rejected the transfer; reserved funds were refunded' },
    },
  });

  registry.registerComponent('securitySchemes', 'CheckoutToken', {
    type: 'http', scheme: 'bearer', bearerFormat: 'Browser checkout session token',
  });
  const uuid = z.string().uuid();
  const method = z.enum(['card','apple_pay','google_pay','paypal','moncash','natcash']);
  const environment = z.enum(['test','live']);
  const currency = z.enum(['HTG','USD']);
  const expiration = z.string().datetime();
  const paymentStatus = z.string().describe('Persisted or normalized payment state, depending on endpoint');
  const widget = z.object({id:uuid,name:z.string(),methods:z.array(method),appearance:z.record(z.string(),z.unknown())});
  const json = (schema:z.ZodType) => ({'application/json':{schema}});
  const errors = (...entries: [number,string][]) => Object.fromEntries(entries.map(([status, description]) =>
    [status,{description,content:json(z.object({error:z.string()}))}]));
  const browserErrors = errors([404,'Session or widget unavailable'],[503,'Checkout unavailable']);
  const browser = [{CheckoutToken:[]}];
  const server = [{BearerAuth:[]}];
  const originHeaders = z.object({Origin:z.string().url()});
  registry.registerPath({
    method:'get',path:'/v1/payments',tags:['Payments'],security:server,
    summary:'List merchant payments; use the individual read to verify an order',
    request:{query:z.object({limit:z.number().int().min(1).max(100).default(50),offset:z.number().int().min(0).default(0)})},
    responses:{200:{description:'Merchant payments sorted by creation date, newest first',content:json(z.object({
      data:z.array(z.object({id:uuid,amount:z.number(),currency,status:paymentStatus,environment}).passthrough()),
      pagination:z.object({limit:z.number(),offset:z.number(),count:z.number(),has_more:z.boolean(),next_offset:z.number().nullable()}),
    }))},...errors([401,'Unauthorized'],[403,'Scope not allowed'],[429,'Rate limit exceeded'],[500,'Internal error'])},
  });
  registry.registerPath({
    method:'get',path:'/v1/payments/{paymentId}',tags:['Payments'],security:server,
    summary:'Read one payment using payments:read',
    request:{params:z.object({paymentId:uuid})},
    responses:{200:{description:'Payment owned by the authenticated merchant in the key environment',content:json(z.object({data:z.object({
      id:uuid,amount:z.number(),currency,status:paymentStatus,environment,merchant_id:uuid,kobara_reference:z.string(),
      created_at:z.string(),expires_at:z.string().nullable(),payment_method:z.string().nullable(),metadata:z.record(z.string(),z.unknown()).nullable(),
    })}))},...errors([400,'Invalid payment ID'],[401,'Secret key required or unauthorized'],[404,'Payment not found'],[503,'Payment read unavailable'])},
  });
  registry.registerPath({
    method:'post',path:'/v1/checkout/sessions',tags:['Checkout sessions'],security:server,
    summary:'Attach a browser session to an existing payment',
    request:{body:{content:json(z.object({
      payment_id:uuid,origin:z.string().max(300),order_reference:z.string().min(1).max(200),
      payment_methods:z.array(method).min(1).max(6),widget_id:uuid.optional(),
    }).strict())}},
    responses:{200:{description:'Session and short-lived token; do not log the token',content:json(z.object({data:z.object({
      id:uuid,client_token:z.string().length(43),payment_id:uuid,expires_at:expiration,
    })}))},...errors([400,'Invalid request or origin'],[401,'Unauthorized'],[403,'Origin, method or widget not authorized'],[404,'Payment not found'],[409,'Payment unavailable or session conflict'],[429,'Rate limit'],[503,'Session unavailable'])},
  });
  const sessionPath = '/v1/checkout/sessions/{sessionId}';
  const sessionRequest = {params:z.object({sessionId:uuid}),headers:originHeaders};
  registry.registerPath({
    method:'get',path:sessionPath,tags:['Checkout sessions'],security:browser,summary:'Read browser checkout session',
    request:sessionRequest,
    responses:{200:{description:'Browser session and filtered methods',content:json(z.object({data:z.object({
      id:uuid,payment_id:uuid,order_reference:z.string(),parent_origin:z.string().url(),amount:z.number(),currency,
      environment,status:paymentStatus,expires_at:expiration,widget:widget.nullable(),payment_methods:z.array(method),
    })}))},...browserErrors},
  });
  registry.registerPath({
    method:'get',path:sessionPath+'/payment-methods',tags:['Checkout sessions'],security:browser,
    summary:'List session methods before device-level wallet detection',
    request:sessionRequest,
    responses:{200:{description:'Empty when the payment is not pending',content:json(z.object({data:z.array(method)}))},...browserErrors},
  });
  registry.registerPath({
    method:'post',path:sessionPath+'/confirm',tags:['Checkout sessions'],security:browser,
    summary:'Get the next navigation target; does not confirm a charge',
    request:{...sessionRequest,body:{content:json(z.object({method}))}},
    responses:{200:{description:'Treat the returned URL as opaque',content:json(z.object({data:z.object({
      type:z.enum(['modal','redirect']),url:z.string().url(),payment_id:uuid,
    })}))},...browserErrors,...errors([409,'Payment method unavailable'])},
  });
  registry.registerPath({
    method:'get',path:'/v1/widgets/{widgetId}/configuration',tags:['Checkout sessions'],security:browser,
    summary:'Read widget configuration for the authorized session',
    request:{params:z.object({widgetId:uuid}),query:z.object({session_id:uuid}),headers:originHeaders},
    responses:{200:{description:'Widget configuration and session-filtered methods',content:json(z.object({data:widget}))},...browserErrors},
  });
  const generator = new OpenApiGeneratorV3(registry.definitions);

  const document = generator.generateDocument({
    openapi: '3.0.0',
    info: {
      version: '1.0.0',
      title: 'Kobara API',
      description: 'The Kobara API for unified local and international payments, plus MonCash and NatCash withdrawals.',
    },
    servers: [{ url: 'https://api.kobara.app' }],
  });

  const outputPath = path.join(process.cwd(), 'public', 'openapi.json');
  fs.writeFileSync(outputPath, JSON.stringify(document, null, 2), 'utf-8');
  console.log(`OpenAPI document generated at ${outputPath}`);
}

// Automatically generate if script is run directly
if (require.main === module) {
  generateOpenAPI();
}
