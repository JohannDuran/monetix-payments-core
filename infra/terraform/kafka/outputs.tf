output "payment_status_changed_topic" {
  description = "Nombre del topico principal de eventos de cambio de estado de pagos."
  value       = kafka_topic.payment_status_changed.name
}

output "payment_status_changed_dlq_topic" {
  description = "Nombre del topico Dead Letter Queue para eventos fallidos de settlement."
  value       = kafka_topic.payment_status_changed_dlq.name
}

output "topic_partitions" {
  description = "Numero de particiones configuradas en los topicos de pagos."
  value       = kafka_topic.payment_status_changed.partitions
}
