package mqtt

import (
	"encoding/json"
	"fmt"
	"time"

	"github.com/dop251/goja"
)

func ExecuteTransformScript(script, payload, msgType, direction string) (string, error) {
	vm := goja.New()
	timer := time.AfterFunc(5*time.Second, func() {
		vm.Interrupt("script execution timeout (5s)")
	})
	defer timer.Stop()

	var inputVal interface{} = payload
	if msgType == "JSON" {
		var parsed interface{}
		if err := json.Unmarshal([]byte(payload), &parsed); err == nil {
			inputVal = parsed
		}
	}

	var resultStr string
	_ = vm.Set("execute", func(call goja.FunctionCall) goja.Value {
		if len(call.Arguments) == 0 {
			return goja.Undefined()
		}
		fn, ok := goja.AssertFunction(call.Arguments[0])
		if !ok {
			panic(vm.NewTypeError("execute requires a callback function"))
		}
		res, err := fn(goja.Undefined(), vm.ToValue(inputVal), vm.ToValue(msgType), vm.ToValue(direction))
		if err != nil {
			panic(err)
		}
		exported := res.Export()
		switch v := exported.(type) {
		case string:
			resultStr = v
		default:
			b, mErr := json.Marshal(v)
			if mErr != nil {
				resultStr = fmt.Sprint(v)
			} else {
				resultStr = string(b)
			}
		}
		return res
	})

	if _, err := vm.RunString(script); err != nil {
		return "", err
	}
	return resultStr, nil
}
