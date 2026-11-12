import swaggerJsdoc from 'swagger-jsdoc';
import { buildSwaggerDefinitions } from './shared/swagger/schemas';

const isCompiled = __filename.endsWith('.js');

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      version: 'v1.0.0',
      title: 'Bank Transaction System API',
      description:
        'Sistema de transacciones bancarias: cuentas, depósitos, retiros, transferencias e historial ' +
        'sobre un libro mayor de partida doble, con autenticación JWT y control de acceso RBAC. ' +
        'Inicia sesión en POST /api/auth/login y usa el accessToken en "Authorize".',
    },
    servers: [{ url: '/' }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
      schemas: buildSwaggerDefinitions(),
    },
  },
  apis: [
    isCompiled
      ? './build/modules/**/infrastructure/http/*.routes.js'
      : './src/modules/**/infrastructure/http/*.routes.ts',
  ],
};

export const swaggerSpec = swaggerJsdoc(options);
