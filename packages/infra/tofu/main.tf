# Everything the app needs, all serverless:
#
# - a Vercel project with its secrets as environment variables,
# - the Neon serverless Postgres database you made in Vercel's Storage tab,
#   connected to the project (Vercel sets DATABASE_URL and friends),
# - a production deployment of the prebuilt app (static site, API function
#   and the daily bank-sync cron job), built by `npm run build`.

locals {
  root = coalesce(var.root, abspath("${path.module}/../../.."))

  # CI passes unset optional secrets as empty strings, so "" counts as not set.
  use_vercel_database = nonsensitive(var.database_url == null || var.database_url == "")
  enable_banking      = (var.enable_banking_application_id != null && var.enable_banking_application_id != "") && nonsensitive(var.enable_banking_private_key != null && var.enable_banking_private_key != "")
  gocardless          = nonsensitive(var.gocardless_secret_id != null && var.gocardless_secret_id != "" && var.gocardless_secret_key != null && var.gocardless_secret_key != "")

  # With Vercel's Neon database, Vercel manages DATABASE_URL itself.
  database_variables = local.use_vercel_database ? {} : { DATABASE_URL = var.database_url }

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

# Creating the database is a one-off click in Vercel (Storage, Create Database,
# Neon): the Vercel provider can look it up and connect it, but not create it.
data "vercel_marketplace_installation" "neon" {
  count = local.use_vercel_database ? 1 : 0
  slug  = "neon"
}

data "vercel_marketplace_resource" "database" {
  count           = local.use_vercel_database ? 1 : 0
  installation_id = data.vercel_marketplace_installation.neon[0].id
  name            = var.database_name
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
      local.database_variables,
      {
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

# Disconnecting (for example on `tofu destroy`) removes the variables from the
# project but never deletes the database.
resource "vercel_marketplace_resource_connection" "database" {
  count        = local.use_vercel_database ? 1 : 0
  project_id   = vercel_project.app.id
  resource_id  = data.vercel_marketplace_resource.database[0].id
  environments = ["production", "preview"]
}

data "vercel_prebuilt_project" "app" {
  path = local.root
}

resource "vercel_deployment" "production" {
  project_id  = vercel_project.app.id
  files       = data.vercel_prebuilt_project.app.output
  path_prefix = data.vercel_prebuilt_project.app.path
  production  = true

  depends_on = [vercel_project_environment_variables.app, vercel_marketplace_resource_connection.database]
}
