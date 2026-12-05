import { connection } from 'next/server'
import { deploymentIdentityResponse, getVercelDeploymentIdentity } from '@brotskyllc/vercel-deployment-refresh/server'

export async function GET() {
  await connection()
  return deploymentIdentityResponse(getVercelDeploymentIdentity(process.env))
}
