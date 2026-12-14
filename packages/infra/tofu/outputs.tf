output "urls" {
  description = "The production domains, for example https://budget-yourname.vercel.app."
  value       = [for domain in vercel_deployment.production.domains : "https://${domain}"]
}

output "deployment_url" {
  description = "This deployment's own URL."
  value       = "https://${vercel_deployment.production.url}"
}

output "neon_project_id" {
  value = local.create_database ? neon_project.database[0].id : null
}
