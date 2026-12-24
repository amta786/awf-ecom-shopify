package com.example.demo.shipping.controller;

import com.example.demo.shipping.engine.ShippingValidationException;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice(basePackages = "com.example.demo.shipping")
@Order(Ordered.HIGHEST_PRECEDENCE)
public class ShippingExceptionHandler {

    @ExceptionHandler(ShippingValidationException.class)
    public ResponseEntity<Map<String, String>> handleValidation(ShippingValidationException ex) {
        Map<String, String> body = new LinkedHashMap<>();
        body.put("error", "ValidationError");
        body.put("message", ex.getMessage());
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(body);
    }
}
