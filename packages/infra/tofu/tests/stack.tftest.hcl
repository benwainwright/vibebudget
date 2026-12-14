# Unit tests for the OpenTofu config, run with `tofu test` against mock
# providers: no Vercel account is touched.

mock_provider "vercel" {
  mock_data "vercel_prebuilt_project" {
    defaults = {
      output = { "config.json" = "abc" }
    }
  }
  mock_data "vercel_marketplace_installation" {
    defaults = {
      id = "icfg_neon"
    }
  }
  mock_data "vercel_marketplace_resource" {
    defaults = {
      id = "store_budget"
    }
  }
  mock_resource "vercel_project" {
    defaults = {
      id = "prj_budget"
    }
  }
  mock_resource "vercel_deployment" {
    defaults = {
      url     = "budget-abc123.vercel.app"
      domains = ["budget.vercel.app"]
    }
  }
}
mock_provider "random" {}

variables {
  state_passphrase = "test-passphrase-123456"
  app_password     = "hunter2"
  # A minimal prebuilt output, as `npm run build` would produce.
  root = "tests/fixture"
}

run "connects_the_vercel_neon_database_and_deploys" {
  assert {
    condition     = data.vercel_marketplace_resource.database[0].name == "budget-db" && data.vercel_marketplace_resource.database[0].installation_id == "icfg_neon"
    error_message = "Should look up the budget-db database of the Neon installation."
  }
  assert {
    condition     = vercel_marketplace_resource_connection.database[0].resource_id == "store_budget" && vercel_marketplace_resource_connection.database[0].project_id == "prj_budget"
    error_message = "The database should be connected to the project."
  }
  assert {
    condition     = vercel_marketplace_resource_connection.database[0].environments == toset(["production", "preview"])
    error_message = "The database should be connected for production and preview."
  }
  assert {
    condition     = toset([for v in vercel_project_environment_variables.app.variables : v.key]) == toset(["APP_PASSWORD", "AUTH_SECRET", "CRON_SECRET"])
    error_message = "Vercel manages DATABASE_URL, so only the app's own variables are set."
  }
  assert {
    condition     = alltrue([for v in vercel_project_environment_variables.app.variables : v.sensitive && toset(v.target) == toset(["production", "preview"])])
    error_message = "Every variable is sensitive and set for production and preview."
  }
  assert {
    condition     = vercel_project.app.resource_config.function_default_regions == toset(["lhr1"]) && vercel_project.app.vercel_authentication.deployment_type == "standard_protection_new"
    error_message = "Project settings are wrong."
  }
  assert {
    condition     = vercel_deployment.production.production && vercel_deployment.production.path_prefix == "tests/fixture"
    error_message = "The prebuilt output should be deployed to production."
  }
  assert {
    condition     = output.urls == ["https://budget.vercel.app"] && output.deployment_url == "https://budget-abc123.vercel.app"
    error_message = "Outputs are wrong."
  }
}

run "uses_another_database" {
  command = plan

  variables {
    database_url = "postgres://existing/db"
  }

  assert {
    condition     = length(vercel_marketplace_resource_connection.database) == 0 && length(data.vercel_marketplace_resource.database) == 0
    error_message = "No Vercel database when database_url is set."
  }
  assert {
    condition     = one([for v in vercel_project_environment_variables.app.variables : v.value if v.key == "DATABASE_URL"]) == "postgres://existing/db"
    error_message = "DATABASE_URL should be the given database."
  }
}

run "adds_bank_provider_credentials" {
  command = plan

  variables {
    enable_banking_application_id = "app-id"
    enable_banking_private_key    = "-----BEGIN PRIVATE KEY-----"
    gocardless_secret_id          = "id"
    gocardless_secret_key         = "key"
  }

  assert {
    condition = toset([for v in vercel_project_environment_variables.app.variables : v.key]) == toset([
      "APP_PASSWORD", "AUTH_SECRET", "CRON_SECRET",
      "ENABLE_BANKING_APPLICATION_ID", "ENABLE_BANKING_PRIVATE_KEY",
      "GOCARDLESS_SECRET_ID", "GOCARDLESS_SECRET_KEY",
    ])
    error_message = "Bank credentials should be added when both halves are set."
  }
}

run "skips_half_configured_providers" {
  command = plan

  variables {
    enable_banking_application_id = "app-id"
    gocardless_secret_key         = "key"
  }

  assert {
    condition     = length(vercel_project_environment_variables.app.variables) == 3
    error_message = "A provider with only half its credentials is left out."
  }
}

run "treats_empty_strings_as_unset" {
  command = plan

  # What CI passes for GitHub secrets that were never created.
  variables {
    database_url                  = ""
    enable_banking_application_id = ""
    enable_banking_private_key    = ""
    gocardless_secret_id          = ""
    gocardless_secret_key         = ""
  }

  assert {
    condition     = length(vercel_marketplace_resource_connection.database) == 1 && length(vercel_project_environment_variables.app.variables) == 3
    error_message = "Empty strings should behave like unset variables."
  }
}
