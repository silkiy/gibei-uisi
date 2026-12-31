// Pure preflight: consumes explicit process environment, never loads .env files
// or contacts/mutates a hosted project. Prints finding codes, not values.
import { validateDeploymentConfig } from '../src/lib/security/deployment-config.ts';
const issues=validateDeploymentConfig(process.env);
if (issues.length) {
  console.error(`Deployment preflight blocked: ${issues.join(', ')}`);
  process.exitCode=1;
} else {
  console.log('PASS: deployment configuration shape. Hosted CAPTCHA/SMTP/RLS/Storage, HTTPS smoke and backup restore remain separate release gates.');
}
