import * as React from "react"
import { cn } from "cn"
import { fieldClass } from "./field-styles"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(fieldClass, "min-h-11 py-2.5", className)}
      {...props}
    />
  )
}

export { Textarea }
