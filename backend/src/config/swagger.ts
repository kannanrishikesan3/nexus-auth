import swaggerJsdoc from 'swagger-jsdoc';

export const swaggerSpec = swaggerJsdoc({
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'Nexus Identity API',
      version: '1.0.0',
      description: 'Enterprise Identity Platform — Auth, RBAC, Organizations, Sessions, MFA, Admin Console.',
    },
    servers: [{ url: '/api/v1' }],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
    },
    security: [{ bearerAuth: [] }],
  },
  apis: ['src/modules/**/*.routes.ts', 'src/modules/**/*.dto.ts'],
});
