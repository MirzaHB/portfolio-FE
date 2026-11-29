variable "aws_region" {
  description = "AWS region for the server."
  type        = string
  default     = "us-east-2"
}

variable "instance_name" {
  description = "Value of the EC2 instance's Name tag."
  type        = string
  default     = "binterest-app-server"
}

variable "instance_type" {
  description = "The EC2 instance's type."
  type        = string
  default     = "t3.micro"
}

variable "security_group_id" {
  description = "Security group from A3 (all traffic open)."
  type        = string
  default     = "sg-098181a2f28203699"
}
