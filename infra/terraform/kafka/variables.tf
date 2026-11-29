variable "kafka_bootstrap_servers" {
  description = "Lista de brokers Kafka/MSK (host:puerto). Obligatorio por entorno, sin valor por defecto."
  type        = list(string)

  validation {
    condition     = length(var.kafka_bootstrap_servers) > 0
    error_message = "Debes especificar al menos un broker en kafka_bootstrap_servers."
  }
}

variable "kafka_tls_enabled" {
  description = "Habilita TLS hacia el cluster Kafka (true obligatorio en produccion/AWS MSK)."
  type        = bool
  default     = true
}

variable "kafka_sasl_mechanism" {
  description = "Mecanismo SASL para autenticar contra el cluster Kafka."
  type        = string
  default     = "scram-sha512"

  validation {
    condition     = contains(["plain", "scram-sha256", "scram-sha512", "aws-iam"], var.kafka_sasl_mechanism)
    error_message = "kafka_sasl_mechanism debe ser uno de: plain, scram-sha256, scram-sha512, aws-iam."
  }
}

variable "topic_partitions" {
  description = "Numero de particiones por topico (particionado por merchantId)."
  type        = number
  default     = 6

  validation {
    condition     = var.topic_partitions >= 1
    error_message = "topic_partitions debe ser al menos 1."
  }
}

variable "replication_factor" {
  description = "Factor de replicacion entre brokers/AZs (3 recomendado en AWS MSK)."
  type        = number
  default     = 3

  validation {
    condition     = var.replication_factor >= 1
    error_message = "replication_factor debe ser al menos 1."
  }
}

variable "min_insync_replicas" {
  description = "Minimo de replicas sincronizadas para aceptar escrituras con acks=all."
  type        = number
  default     = 2

  validation {
    condition     = var.min_insync_replicas >= 1
    error_message = "min_insync_replicas debe ser al menos 1."
  }
}

variable "status_changed_retention_ms" {
  description = "Retencion en milisegundos del topico payment.status-changed (default: 7 dias)."
  type        = string
  default     = "604800000"
}

variable "dlq_retention_ms" {
  description = "Retencion en milisegundos del topico payment.status-changed.dlq (default: 30 dias)."
  type        = string
  default     = "2592000000"
}
