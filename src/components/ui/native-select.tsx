import * as React from "react"
import { cn } from "cn"
import { fieldClass, fieldHeightClass } from "./field-styles"

function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      data-slot="native-select"
      className={cn(fieldClass, fieldHeightClass, "py-1", className)}
      {...props}
    />
  )
}

export { NativeSelect }
