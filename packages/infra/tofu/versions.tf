terraform {
  required_version = ">= 1.10"

  required_providers {
    vercel = {
      source  = "vercel/vercel"
      version = "~> 5.32"
    }
    neon = {
      source  = "kislerdm/neon"
      version = "~> 0.18"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.7"
    }
  }

  # State lives in a Postgres database you own (a small, separate Neon project
  # works well). The connection string comes from the PG_CONN_STR environment
  # variable, so it never appears in the code.
  backend "pg" {}

  # The state holds secrets (database URL, generated session and cron secrets),
  # so OpenTofu encrypts it with a key derived from TF_VAR_state_passphrase
  # before it leaves your machine or the CI runner.
  encryption {
    key_provider "pbkdf2" "passphrase" {
      passphrase = var.state_passphrase
    }
    method "aes_gcm" "default" {
      keys = key_provider.pbkdf2.passphrase
    }
    state {
      method   = method.aes_gcm.default
      enforced = true
    }
    plan {
      method   = method.aes_gcm.default
      enforced = true
    }
  }
}

# Reads VERCEL_API_TOKEN from the environment.
provider "vercel" {
  team = var.vercel_team == "" ? null : var.vercel_team
}

# Reads NEON_API_KEY from the environment. Only used when database_url is not set.
provider "neon" {}
