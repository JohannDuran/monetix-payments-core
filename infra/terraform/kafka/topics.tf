resource "kafka_topic" "payment_status_changed" {
  name               = "payment.status-changed"
  replication_factor = var.replication_factor
  partitions         = var.topic_partitions

  config = {
    "cleanup.policy"                 = "delete"
    "retention.ms"                   = var.status_changed_retention_ms
    "min.insync.replicas"            = tostring(var.min_insync_replicas)
    "unclean.leader.election.enable" = "false"
  }
}

resource "kafka_topic" "payment_status_changed_dlq" {
  name               = "payment.status-changed.dlq"
  replication_factor = var.replication_factor
  partitions         = var.topic_partitions

  config = {
    "cleanup.policy"                 = "delete"
    "retention.ms"                   = var.dlq_retention_ms
    "min.insync.replicas"            = tostring(var.min_insync_replicas)
    "unclean.leader.election.enable" = "false"
  }
}
