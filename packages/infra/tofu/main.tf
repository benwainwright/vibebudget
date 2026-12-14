# Everything the app needs, all serverless:
#
# - a Neon serverless Postgres database (scales to zero when idle),
# - a Vercel project with its secrets as environment variables,
# - a production deployment of the prebuilt app (static site, API function
#   and the daily bank-sync cron job), built by `npm run build`.

locals {
  root = coalesce(var.root, abspath("${path.module}/../../.."))

  # CI passes unset optional secrets as empty strings, so "" counts as not set.
  create_database = nonsensitive(var.database_url == null || var.database_url == "")
  enable_banking  = (var.enable_banking_application_id != null && var.enable_banking_application_id != "") && nonsensitive(var.enable_banking_private_key != null && var.enable_banking_private_key != "")
  gocardless      = nonsensitive(var.gocardless_secret_id != null && var.gocardless_secret_id != "" && var.gocardless_secret_key != null && var.gocardless_secret_key != "")

  database_url = local.create_database ? neon_project.database[0].connection_uri_pooler : var.database_url

  bank_variables = merge(
    local.enable_banking ? {
      ENABLE_BANKING_APPLICATION_ID = var.enable_banking_application_id
      ENABLE_BANKING_PRIVATE_KEY    = var.enable_banking_private_key
    } : {},
    local.gocardless ? {
      GOCARDLESS_SECRET_ID  = var.gocardless_secret_id
      GOCARDLESS_SECRET_KEY = var.gocardless_secret_key
    } : {},
  )
}

resource "neon_project" "database" {
  count = local.create_database ? 1 : 0

  name      = var.project_name
  region_id = var.neon_region
  # The free plan keeps at most 6 hours of history.
  history_retention_seconds = 21600

  lifecycle {
    # Stops `tofu destroy` deleting the database, and your budget, by accident.
    prevent_destroy = true
  }
}

resource "random_password" "auth_secret" {
  length  = 48
  special = false
}

# Vercel sends this as a bearer token when it runs the cron job.
resource "random_password" "cron_secret" {
  length  = 48
  special = false
}

resource "vercel_project" "app" {
  name = var.project_name

  resource_config = {
    function_default_regions = [var.function_region]
  }

  # Production is public (the app has its own sign-in); previews need a Vercel login.
  vercel_authentication = {
    deployment_type = "standard_protection_new"
  }
}

resource "vercel_project_environment_variables" "app" {
  project_id = vercel_project.app.id

  variables = [
    for key, value in merge(
      {
        DATABASE_URL = local.database_url
        APP_PASSWORD = var.app_password
        AUTH_SECRET  = random_password.auth_secret.result
        CRON_SECRET  = random_password.cron_secret.result
      },
      local.bank_variables,
      ) : {
      key       = key
      value     = value
      target    = ["production", "preview"]
      sensitive = true
    }
  ]
}

data "vercel_prebuilt_project" "app" {
  path = local.root
}

resource "vercel_deployment" "production" {
  project_id  = vercel_project.app.id
  files       = data.vercel_prebuilt_project.app.output
  path_prefix = data.vercel_prebuilt_project.app.path
  production  = true

  depends_on = [vercel_project_environment_variables.app]
}
