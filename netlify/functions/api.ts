/**
 * Netlify Function Entry Point
 * Haidar Bhai 1 Digital Network
 *
 * Wraps the full-featured Express payment backend with serverless-http
 * for instant serverless execution on Netlify Functions.
 */

import serverless from 'serverless-http';
import { createExpressApp } from '../../server/app.js';

const app = createExpressApp({ isServerless: true });

export const handler = serverless(app);
