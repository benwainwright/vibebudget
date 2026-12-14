variable "state_passphrase" {
  description = "Encrypts the OpenTofu state and plans. At least 16 characters; keep it safe, the state cannot be read without it."
  type        = string
  sensitive   = true
}

variable "project_name" {
  description = "Vercel project name; also the default *.vercel.app subdomain and the Neon project name."
  type        = string
  default     = "budget"
}

variable "vercel_team" {
  description = "Vercel team slug or id. Leave null for a personal account."
  type        = string
  default     = null
}

variable "function_region" {
  description = "Vercel region for the API function, ideally next to the database."
  type        = string
  default     = "lhr1"
}

variable "neon_region" {
  description = "Neon region for the database."
  type        = string
  default     = "aws-eu-west-2"
}

variable "database_url" {
  description = "Use an existing Postgres database instead of creating one on Neon."
  type        = string
  default     = null
  sensitive   = true
}

variable "app_password" {
  description = "The password you sign in to the app with."
  type        = string
  sensitive   = true
}

variable "enable_banking_application_id" {
  description = "Enable Banking application id (optional)."
  type        = string
  default     = null
}

variable "enable_banking_private_key" {
  description = "Enable Banking application private key, PEM contents (optional)."
  type        = string
  default     = null
  sensitive   = true
}

variable "gocardless_secret_id" {
  description = "GoCardless Bank Account Data secret id (optional)."
  type        = string
  default     = null
  sensitive   = true
}

variable "gocardless_secret_key" {
  description = "GoCardless Bank Account Data secret key (optional)."
  type        = string
  default     = null
  sensitive   = true
}

variable "root" {
  description = "Repository root, containing the prebuilt .vercel/output directory."
  type        = string
  default     = null
}
