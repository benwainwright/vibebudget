# Unit tests for the OpenTofu config, run with `tofu test` against mock
# providers: no Vercel or Neon account is touched.

mock_provider "vercel" {
  mock_data "vercel_prebuilt_project" {
    defaults = {
      output = { "config.json" = "abc" }
    }
  }
  mock_resource "vercel_deployment" {
    defaults = {
      url     = "budget-abc123.vercel.app"
      domains = ["budget.vercel.app"]
    }
  }
}
mock_provider "neon" {}
mock_provider "random" {}

variables {
  state_passphrase = "test-passphrase-123456"
  app_password     = "hunter2"
  # A minimal prebuilt output, as `npm run build` would produce.
  root = "tests/fixture"
}

# Only planned: applying it would leave a Neon project that prevent_destroy
# (rightly) refuses to clean up.
run "creates_neon_database_by_default" {
  command = plan

  assert {
    condition     = length(neon_project.database) == 1
    error_message = "Expected a Neon project."
  }
  assert {
    condition     = neon_project.database[0].region_id == "aws-eu-west-2" && neon_project.database[0].name == "budget"
    error_message = "Neon project should be named after the project, in London."
  }
  assert {
    condition     = toset([for v in vercel_project_environment_variables.app.variables : v.key]) == toset(["DATABASE_URL", "APP_PASSWORD", "AUTH_SECRET", "CRON_SECRET"])
    error_message = "Without bank credentials only the core variables are set."
  }
  assert {
    condition     = alltrue([for v in vercel_project_environment_variables.app.variables : v.sensitive && toset(v.target) == toset(["production", "preview"])])
    error_message = "Every variable is sensitive and set for production and preview."
  }
  assert {
    condition     = vercel_project.app.resource_config.function_default_regions == toset(["lhr1"]) && vercel_project.app.vercel_authentication.deployment_type == "standard_protection_new"
    error_message = "Project settings are wrong."
  }
}

run "uses_an_existing_database_and_deploys" {
  command = apply

  variables {
    database_url = "postgres://existing/db"
  }
  assert {
    condition     = vercel_deployment.production.production && vercel_deployment.production.path_prefix == "tests/fixture"
    error_message = "The prebuilt output should be deployed to production."
  }
  assert {
    condition     = output.urls == ["https://budget.vercel.app"] && output.deployment_url == "https://budget-abc123.vercel.app"
    error_message = "Outputs are wrong."
  }

  assert {
    condition     = length(neon_project.database) == 0
    error_message = "No Neon project when database_url is set."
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
      "DATABASE_URL", "APP_PASSWORD", "AUTH_SECRET", "CRON_SECRET",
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
    condition     = length(vercel_project_environment_variables.app.variables) == 4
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
    condition     = length(neon_project.database) == 1 && length(vercel_project_environment_variables.app.variables) == 4
    error_message = "Empty strings should behave like unset variables."
  }
}
